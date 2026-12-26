import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { bidsApi } from '../../services/endpoints';
import StatusBadge from '../../components/ui/StatusBadge';
import { PageLoader } from '../../components/ui/Loader';
import AlertBanner from '../../components/ui/AlertBanner';
import { formatCurrency, formatDate, getApiErrorMessage } from '../../utils/format';

export default function AdminBidsPage() {
  const [bids, setBids] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await bidsApi.listAll(statusFilter ? { status: statusFilter } : undefined);
        if (active) setBids(res.data.bids || []);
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
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">All Platform Bids</h1>
          <p className="mt-1 text-sm text-slate-500">Audit freelancer proposals across all gigs.</p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="input-field w-44"
        >
          <option value="">All statuses</option>
          <option value="pending">Pending</option>
          <option value="accepted">Accepted</option>
          <option value="rejected">Rejected</option>
          <option value="withdrawn">Withdrawn</option>
        </select>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      {loading ? (
        <PageLoader label="Loading bids..." />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Gig</th>
                  <th className="px-5 py-3.5">Freelancer</th>
                  <th className="px-5 py-3.5">Amount</th>
                  <th className="px-5 py-3.5">Days</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bids.map((b) => (
                  <tr key={b.id}>
                    <td className="px-5 py-3.5">
                      <Link to={`/gigs/${b.gig_id}`} className="font-semibold text-slate-900 hover:text-emerald-700">
                        {b.gig_title}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{b.freelancer_name}</td>
                    <td className="px-5 py-3.5 font-bold text-slate-900 tabular-nums">
                      {formatCurrency(b.amount)}
                    </td>
                    <td className="px-5 py-3.5 text-slate-600 tabular-nums">{b.delivery_days}</td>
                    <td className="px-5 py-3.5">
                      <StatusBadge status={b.status} />
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-500">{formatDate(b.created_at)}</td>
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
