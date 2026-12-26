import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PlusCircle, Eye, Edit3, Trash2, Ban } from 'lucide-react';
import { gigsApi } from '../../services/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../../components/ui/StatusBadge';
import { PageLoader } from '../../components/ui/Loader';
import EmptyState from '../../components/ui/EmptyState';
import AlertBanner from '../../components/ui/AlertBanner';
import { formatCurrency, formatDate, getApiErrorMessage } from '../../utils/format';

export default function ClientGigsPage() {
  const { user } = useAuth();
  const toast = useToast();

  const [gigs, setGigs] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadGigs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { clientId: user.id, limit: 50, sort: 'newest' };
      if (statusFilter) params.status = statusFilter;
      const res = await gigsApi.list(params);
      setGigs(res.data.gigs || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [user.id, statusFilter]);

  useEffect(() => {
    loadGigs();
  }, [loadGigs]);

  const handleCancel = async (id) => {
    if (!window.confirm('Cancel this open gig? Pending bids will be rejected.')) return;
    try {
      await gigsApi.cancel(id);
      toast.success('Gig cancelled.');
      await loadGigs();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this gig permanently?')) return;
    try {
      await gigsApi.remove(id);
      toast.success('Gig deleted.');
      await loadGigs();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            My Gigs & Applicants
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Click any gig to inspect freelancer bids and accept a proposal.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="input-field w-40"
          >
            <option value="">All statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <Link to="/dashboard/client/gigs/new" className="btn-primary shrink-0">
            <PlusCircle className="h-4 w-4" />
            Post Gig
          </Link>
        </div>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      {loading ? (
        <PageLoader label="Loading your gigs..." />
      ) : gigs.length === 0 ? (
        <EmptyState
          title="No gigs posted yet"
          description="Publish your first gig to start receiving proposals from freelancers."
          action={
            <Link to="/dashboard/client/gigs/new" className="btn-primary">
              Post a Gig
            </Link>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Gig Title</th>
                  <th className="px-5 py-3.5">Budget</th>
                  <th className="px-5 py-3.5">Bids</th>
                  <th className="px-5 py-3.5">Deadline</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gigs.map((gig) => (
                  <tr key={gig.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <Link
                        to={`/gigs/${gig.id}`}
                        className="font-semibold text-slate-900 hover:text-emerald-700"
                      >
                        {gig.title}
                      </Link>
                    </td>
                    <td className="px-5 py-4 font-bold text-slate-900 tabular-nums">
                      {formatCurrency(gig.budget)}
                    </td>
                    <td className="px-5 py-4 tabular-nums">
                      <Link
                        to={`/gigs/${gig.id}`}
                        className="font-semibold text-emerald-700 hover:underline"
                      >
                        {gig.bid_count || 0} bid{gig.bid_count === 1 ? '' : 's'}
                      </Link>
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-500">{formatDate(gig.deadline)}</td>
                    <td className="px-5 py-4">
                      <StatusBadge status={gig.status} />
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1">
                        <Link to={`/gigs/${gig.id}`} className="btn-ghost p-2" title="View & bids">
                          <Eye className="h-4 w-4" />
                        </Link>
                        {gig.status === 'open' && (
                          <>
                            <Link
                              to={`/dashboard/client/gigs/${gig.id}/edit`}
                              className="btn-ghost p-2"
                              title="Edit gig"
                            >
                              <Edit3 className="h-4 w-4" />
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleCancel(gig.id)}
                              className="btn-ghost p-2 text-amber-600 hover:bg-amber-50"
                              title="Cancel gig"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(gig.id)}
                          className="btn-ghost p-2 text-rose-600 hover:bg-rose-50"
                          title="Delete gig"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
