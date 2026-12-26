import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Ban, Trash2 } from 'lucide-react';
import { gigsApi } from '../../services/endpoints';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../../components/ui/StatusBadge';
import { PageLoader } from '../../components/ui/Loader';
import AlertBanner from '../../components/ui/AlertBanner';
import { formatCurrency, formatDate, getApiErrorMessage } from '../../utils/format';

export default function AdminGigsPage() {
  const toast = useToast();
  const [gigs, setGigs] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 50, sort: 'newest' };
      if (statusFilter) params.status = statusFilter;
      const res = await gigsApi.list(params);
      setGigs(res.data.gigs || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCancel = async (id) => {
    if (!window.confirm('Cancel this gig?')) return;
    try {
      await gigsApi.cancel(id);
      toast.success('Gig cancelled.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this gig?')) return;
    try {
      await gigsApi.remove(id);
      toast.success('Gig deleted.');
      await load();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">All Platform Gigs</h1>
          <p className="mt-1 text-sm text-slate-500">Inspect, cancel, or delete non-contracted gigs.</p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field w-44"
        >
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="in_progress">In Progress</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      {loading ? (
        <PageLoader label="Loading gigs..." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Gig</th>
                  <th className="px-5 py-3.5">Client</th>
                  <th className="px-5 py-3.5">Budget</th>
                  <th className="px-5 py-3.5">Bids</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {gigs.map((gig) => (
                  <tr key={gig.id}>
                    <td className="px-5 py-3.5">
                      <Link to={`/gigs/${gig.id}`} className="font-semibold text-slate-900 hover:text-emerald-700">
                        {gig.title}
                      </Link>
                      <p className="text-xs text-slate-500">{formatDate(gig.created_at)}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{gig.client_name}</td>
                    <td className="px-5 py-3.5 font-bold text-slate-900 tabular-nums">
                      {formatCurrency(gig.budget)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 tabular-nums">{gig.bid_count ?? 0}</td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={gig.status} />
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1">
                        <Link to={`/gigs/${gig.id}`} className="btn-ghost p-2" title="View">
                          <Eye className="h-4 w-4" />
                        </Link>
                        {gig.status === 'open' && (
                          <button
                            type="button"
                            onClick={() => handleCancel(gig.id)}
                            className="btn-ghost p-2 text-amber-600 hover:bg-amber-50"
                            title="Cancel"
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(gig.id)}
                          className="btn-ghost p-2 text-rose-600 hover:bg-rose-50"
                          title="Delete"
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
