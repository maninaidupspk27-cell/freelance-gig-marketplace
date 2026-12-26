import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { contractsApi } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/ui/StatusBadge';
import { PageLoader } from '../components/ui/Loader';
import EmptyState from '../components/ui/EmptyState';
import AlertBanner from '../components/ui/AlertBanner';
import { formatCurrency, formatDate, getApiErrorMessage } from '../utils/format';

export default function ContractsPage() {
  const { user } = useAuth();
  const [contracts, setContracts] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await contractsApi.list(statusFilter ? { status: statusFilter } : undefined);
        if (active) setContracts(res.data.contracts || []);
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
  }, [statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {user.role === 'admin' ? 'All Platform Contracts' : 'My Contracts'}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track milestones, deliverables, approvals, and contract completion progress.
          </p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field w-44"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      {loading ? (
        <PageLoader label="Loading contracts..." />
      ) : contracts.length === 0 ? (
        <EmptyState
          title="No contracts found"
          description="Contracts are created automatically when a client accepts a freelancer's bid."
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {contracts.map((ct) => (
            <Link
              key={ct.id}
              to={`/contracts/${ct.id}`}
              className="card group p-6 flex flex-col gap-4 transition hover:border-emerald-300 hover:shadow-elevated"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-400">Contract #{ct.id}</p>
                  <h2 className="mt-1 text-lg font-bold text-slate-900 group-hover:text-emerald-700 transition line-clamp-1">
                    {ct.gig_title}
                  </h2>
                </div>
                <StatusBadge status={ct.status} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-400">Client</p>
                  <p className="mt-0.5 font-semibold text-slate-800 truncate">{ct.client_name}</p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-slate-400">Freelancer</p>
                  <p className="mt-0.5 font-semibold text-slate-800 truncate">{ct.freelancer_name}</p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="font-semibold text-slate-600">
                    Milestones ({ct.approved_milestones}/{ct.total_milestones} approved)
                  </span>
                  <span className="font-bold text-emerald-700 tabular-nums">
                    {ct.progress_percent || 0}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all"
                    style={{ width: `${ct.progress_percent || 0}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-4 text-sm">
                <div>
                  <span className="text-xs text-slate-400 block">Agreed Amount</span>
                  <span className="font-extrabold text-slate-900 tabular-nums">
                    {formatCurrency(ct.agreed_amount)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-xs text-slate-400 block">Started</span>
                  <span className="text-xs font-semibold text-slate-600">
                    {formatDate(ct.started_at)}
                  </span>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-600 transition" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
