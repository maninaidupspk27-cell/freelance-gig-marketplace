import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Briefcase, FileText, PlusCircle, DollarSign, Users, ArrowRight } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { gigsApi, contractsApi } from '../../services/endpoints';
import { useAuth } from '../../context/AuthContext';
import StatCard from '../../components/ui/StatCard';
import StatusBadge from '../../components/ui/StatusBadge';
import { PageLoader } from '../../components/ui/Loader';
import AlertBanner from '../../components/ui/AlertBanner';
import { formatCurrency, formatDate, getApiErrorMessage } from '../../utils/format';

export default function ClientDashboard() {
  const { user } = useAuth();
  const [gigs, setGigs] = useState([]);
  const [contracts, setContracts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const [gigsRes, contractsRes] = await Promise.all([
          gigsApi.list({ clientId: user.id, limit: 50, sort: 'newest' }),
          contractsApi.list(),
        ]);
        if (!active) return;
        setGigs(gigsRes.data.gigs || []);
        setContracts(contractsRes.data.contracts || []);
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
  }, [user.id]);

  if (loading) return <PageLoader label="Loading your client workspace..." />;

  const openGigs = gigs.filter((g) => g.status === 'open');
  const totalBids = gigs.reduce((sum, g) => sum + Number(g.bid_count || 0), 0);
  const activeContracts = contracts.filter((c) => c.status === 'active');
  const totalCommitted = contracts.reduce((sum, c) => sum + Number(c.agreed_amount || 0), 0);

  const statusData = ['open', 'in_progress', 'completed', 'cancelled'].map((status) => ({
    status: status.replace('_', ' '),
    count: gigs.filter((g) => g.status === status).length,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-sky-600">
            Client Workspace
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
            Welcome back, {user.name.split(' ')[0]}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Manage your posted gigs, review freelancer bids, and approve milestone deliverables.
          </p>
        </div>
        <Link to="/dashboard/client/gigs/new" className="btn-primary">
          <PlusCircle className="h-4 w-4" />
          Post a New Gig
        </Link>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Open Gigs"
          value={openGigs.length}
          hint={`${gigs.length} total posted`}
          icon={Briefcase}
          accent="emerald"
        />
        <StatCard
          label="Bids Received"
          value={totalBids}
          hint="Across all your gigs"
          icon={Users}
          accent="amber"
        />
        <StatCard
          label="Active Contracts"
          value={activeContracts.length}
          hint={`${contracts.length} total contracts`}
          icon={FileText}
          accent="sky"
        />
        <StatCard
          label="Contract Value"
          value={formatCurrency(totalCommitted)}
          hint="Total agreed amounts"
          icon={DollarSign}
          accent="indigo"
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5 card p-6">
          <h2 className="text-base font-bold text-slate-900">Gigs by Status</h2>
          <p className="text-xs text-slate-500 mb-4">Distribution of your posted projects</p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="status" tick={{ fontSize: 11, fill: '#64748b' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#64748b' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f172a" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold text-slate-900">Recent Gigs & Applicants</h2>
            <Link to="/dashboard/client/gigs" className="text-xs font-bold text-emerald-700 hover:underline">
              Manage all →
            </Link>
          </div>
          {gigs.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-500">You haven't posted any gigs yet.</p>
              <Link to="/dashboard/client/gigs/new" className="btn-primary mt-4">
                Post Your First Gig
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {gigs.slice(0, 5).map((gig) => (
                <Link
                  key={gig.id}
                  to={`/gigs/${gig.id}`}
                  className="py-3.5 flex items-center justify-between gap-4 hover:bg-slate-50/60 rounded-lg px-2 transition"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-slate-900">{gig.title}</p>
                    <p className="text-xs text-slate-500">
                      {gig.bid_count || 0} bid{gig.bid_count === 1 ? '' : 's'} · Deadline:{' '}
                      {formatDate(gig.deadline)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">
                      {formatCurrency(gig.budget)}
                    </span>
                    <StatusBadge status={gig.status} />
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
