import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DollarSign,
  FileText,
  Gavel,
  Star,
  ArrowRight,
  Search,
  Award,
  Download,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { bidsApi, contractsApi, reportsApi, reviewsApi } from '../../services/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import StatCard from '../../components/ui/StatCard';
import StatusBadge from '../../components/ui/StatusBadge';
import { PageLoader } from '../../components/ui/Loader';
import AlertBanner from '../../components/ui/AlertBanner';
import { formatCurrency, formatDate, getApiErrorMessage, MONTH_NAMES } from '../../utils/format';

export default function FreelancerDashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const currentYear = new Date().getFullYear();

  const [bids, setBids] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [earnings, setEarnings] = useState({ summary: { total_earnings: 0 }, monthly: [] });
  const [ratingSummary, setRatingSummary] = useState({ avg_rating: 0, total_reviews: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [bidsRes, contractsRes, earnRes, revRes] = await Promise.all([
          bidsApi.listMy(),
          contractsApi.list(),
          reportsApi.yearlyEarningsSummary({ year: currentYear }),
          reviewsApi.listForUser(user.id, { page: 1, limit: 1 }),
        ]);
        if (!active) return;
        setBids(bidsRes.data.bids || []);
        setContracts(contractsRes.data.contracts || []);
        setEarnings(earnRes.data || { summary: { total_earnings: 0 }, monthly: [] });
        setRatingSummary(revRes.data.rating_summary || { avg_rating: 0, total_reviews: 0 });
      } catch (err) {
        if (active) setError(getApiErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [user.id, currentYear]);

  if (loading) return <PageLoader label="Loading your freelancer workspace..." />;

  const activeContracts = contracts.filter((c) => c.status === 'active');
  const pendingBids = bids.filter((b) => b.status === 'pending');

  const chartData = MONTH_NAMES.map((name, idx) => {
    const match = (earnings.monthly || []).find((m) => Number(m.month) === idx + 1);
    return {
      month: name.slice(0, 3),
      earnings: match ? Number(match.total_earnings) : 0,
    };
  });

  const handleQuickCsv = async () => {
    try {
      const month = new Date().getMonth() + 1;
      await reportsApi.downloadMonthlyEarningsCsv({ year: currentYear, month });
      toast.success('Monthly CSV earnings report downloaded!');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
            Freelancer Workspace
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Welcome back, {user.name.split(' ')[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track proposals, active milestones, verified ratings, and {currentYear} earnings.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <button type="button" onClick={handleQuickCsv} className="btn-secondary">
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <Link to="/gigs" className="btn-primary">
            <Search className="h-4 w-4" />
            Find New Gigs
          </Link>
        </div>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label={`${currentYear} Earnings`}
          value={formatCurrency(earnings.summary?.total_earnings || 0)}
          hint={`${earnings.summary?.approved_milestones || 0} approved milestone(s)`}
          icon={DollarSign}
          accent="emerald"
        />
        <StatCard
          label="Active Contracts"
          value={activeContracts.length}
          hint={`${contracts.length} total contract(s)`}
          icon={FileText}
          accent="sky"
        />
        <StatCard
          label="Pending Bids"
          value={pendingBids.length}
          hint={`${bids.length} total submitted`}
          icon={Gavel}
          accent="amber"
        />
        <StatCard
          label="Average Rating"
          value={ratingSummary.avg_rating ? Number(ratingSummary.avg_rating).toFixed(1) : 'New'}
          hint={`${ratingSummary.total_reviews || 0} verified review(s)`}
          icon={Star}
          accent="indigo"
        />
      </div>

      {/* Earnings Chart */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 card p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {currentYear} Monthly Earnings
              </h2>
              <p className="text-xs text-slate-500">Approved milestones grouped by month</p>
            </div>
            <Link to="/reports" className="text-xs font-bold text-emerald-700 hover:underline">
              Full reports →
            </Link>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="earnFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 12, fill: '#64748b' }} />
                <YAxis tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip formatter={(v) => [formatCurrency(v), 'Earnings']} />
                <Area
                  type="monotone"
                  dataKey="earnings"
                  stroke="#059669"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#earnFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Skills Card */}
        <div className="lg:col-span-4 card p-6 flex flex-col">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 inline-flex items-center gap-2">
              <Award className="h-4 w-4 text-emerald-600" />
              My Skills
            </h2>
            <Link to="/dashboard/freelancer/skills" className="text-xs font-bold text-emerald-700 hover:underline">
              Manage
            </Link>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 flex-1 content-start">
            {user.skills?.length > 0 ? (
              user.skills.map((s) => (
                <span
                  key={s.id}
                  className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200"
                >
                  {s.name}
                </span>
              ))
            ) : (
              <p className="text-sm text-slate-500">
                No skills added yet. Add skills so clients can evaluate your expertise.
              </p>
            )}
          </div>
          <Link to="/dashboard/freelancer/skills" className="btn-secondary mt-5 w-full">
            Update Skills
          </Link>
        </div>
      </div>

      {/* Recent Bids & Active Contracts */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">Recent Bids</h2>
            <Link to="/dashboard/freelancer/bids" className="text-xs font-bold text-emerald-700 hover:underline">
              View all
            </Link>
          </div>
          {bids.length === 0 ? (
            <p className="text-sm text-slate-500">You haven't submitted any bids yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {bids.slice(0, 5).map((bid) => (
                <div key={bid.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      to={`/gigs/${bid.gig_id}`}
                      className="block truncate text-sm font-semibold text-slate-900 hover:text-emerald-700"
                    >
                      {bid.gig_title}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {bid.delivery_days} days · {formatDate(bid.created_at)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatCurrency(bid.amount)}
                    </span>
                    <StatusBadge status={bid.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">Active Contracts</h2>
            <Link to="/contracts" className="text-xs font-bold text-emerald-700 hover:underline">
              View all
            </Link>
          </div>
          {activeContracts.length === 0 ? (
            <p className="text-sm text-slate-500">No active contracts yet.</p>
          ) : (
            <div className="space-y-4">
              {activeContracts.slice(0, 4).map((ct) => (
                <Link
                  key={ct.id}
                  to={`/contracts/${ct.id}`}
                  className="block rounded-xl border border-slate-200 p-4 hover:border-emerald-300 transition"
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="truncate text-sm font-bold text-slate-900">{ct.gig_title}</p>
                    <span className="text-sm font-extrabold text-slate-900 tabular-nums">
                      {formatCurrency(ct.agreed_amount)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">Client: {ct.client_name}</p>
                  <div className="mt-3 flex items-center gap-3">
                    <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${ct.progress_percent || 0}%` }}
                      />
                    </div>
                    <span className="text-xs font-bold text-slate-700 tabular-nums">
                      {ct.progress_percent || 0}%
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
