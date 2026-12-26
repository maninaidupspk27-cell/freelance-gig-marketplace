import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit3, Trash2, Ban, Search } from 'lucide-react';
import { bidsApi } from '../../services/endpoints';
import { useToast } from '../../context/ToastContext';
import StatusBadge from '../../components/ui/StatusBadge';
import Modal from '../../components/ui/Modal';
import { PageLoader } from '../../components/ui/Loader';
import EmptyState from '../../components/ui/EmptyState';
import AlertBanner from '../../components/ui/AlertBanner';
import { formatCurrency, formatDate, getApiErrorMessage } from '../../utils/format';

export default function FreelancerBidsPage() {
  const toast = useToast();
  const [bids, setBids] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editingBid, setEditingBid] = useState(null);
  const [editForm, setEditForm] = useState({ amount: '', delivery_days: '', proposal: '' });
  const [saving, setSaving] = useState(false);

  const loadBids = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await bidsApi.listMy(statusFilter ? { status: statusFilter } : undefined);
      setBids(res.data.bids || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    loadBids();
  }, [loadBids]);

  const openEdit = (bid) => {
    setEditingBid(bid);
    setEditForm({
      amount: String(bid.amount),
      delivery_days: String(bid.delivery_days),
      proposal: bid.proposal,
    });
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await bidsApi.update(editingBid.id, {
        amount: Number(editForm.amount),
        delivery_days: Number(editForm.delivery_days),
        proposal: editForm.proposal.trim(),
      });
      toast.success('Bid updated!');
      setEditingBid(null);
      await loadBids();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleWithdraw = async (bidId) => {
    if (!window.confirm('Withdraw this pending bid?')) return;
    try {
      await bidsApi.withdraw(bidId);
      toast.success('Bid withdrawn.');
      await loadBids();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDelete = async (bidId) => {
    if (!window.confirm('Permanently delete this bid?')) return;
    try {
      await bidsApi.remove(bidId);
      toast.success('Bid deleted.');
      await loadBids();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">My Bids</h1>
          <p className="mt-1 text-sm text-slate-500">
            Update, withdraw, or remove your submitted proposals.
          </p>
        </div>
        <div className="flex items-center gap-3">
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
          <Link to="/gigs" className="btn-primary shrink-0">
            <Search className="h-4 w-4" />
            Browse Gigs
          </Link>
        </div>
      </div>

      {error && <AlertBanner type="error">{error}</AlertBanner>}

      {loading ? (
        <PageLoader label="Loading your bids..." />
      ) : bids.length === 0 ? (
        <EmptyState
          title="No bids found"
          description="Submit a proposal on an open gig to get started."
          action={
            <Link to="/gigs" className="btn-primary">
              Explore Open Gigs
            </Link>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Gig</th>
                  <th className="px-5 py-3.5">Amount</th>
                  <th className="px-5 py-3.5">Timeline</th>
                  <th className="px-5 py-3.5">Status</th>
                  <th className="px-5 py-3.5">Submitted</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {bids.map((bid) => (
                  <tr key={bid.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-4">
                      <Link
                        to={`/gigs/${bid.gig_id}`}
                        className="font-semibold text-slate-900 hover:text-emerald-700"
                      >
                        {bid.gig_title}
                      </Link>
                      <p className="text-xs text-slate-500">Client: {bid.client_name}</p>
                    </td>
                    <td className="px-5 py-4 font-bold text-slate-900 tabular-nums">
                      {formatCurrency(bid.amount)}
                    </td>
                    <td className="px-5 py-4 text-slate-600 tabular-nums">
                      {bid.delivery_days} day{bid.delivery_days === 1 ? '' : 's'}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={bid.status} />
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-500">{formatDate(bid.created_at)}</td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-1.5">
                        {bid.status === 'pending' && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(bid)}
                              className="btn-ghost p-2"
                              title="Edit bid"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleWithdraw(bid.id)}
                              className="btn-ghost p-2 text-amber-600 hover:bg-amber-50"
                              title="Withdraw bid"
                            >
                              <Ban className="h-4 w-4" />
                            </button>
                          </>
                        )}
                        {bid.status !== 'accepted' && (
                          <button
                            type="button"
                            onClick={() => handleDelete(bid.id)}
                            className="btn-ghost p-2 text-rose-600 hover:bg-rose-50"
                            title="Delete bid"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(editingBid)}
        onClose={() => setEditingBid(null)}
        title="Edit Pending Bid"
        subtitle={editingBid?.gig_title}
      >
        <form onSubmit={handleSaveEdit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Bid Amount ($)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={editForm.amount}
                onChange={(e) => setEditForm((p) => ({ ...p, amount: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Delivery Days</label>
              <input
                type="number"
                min="1"
                step="1"
                required
                value={editForm.delivery_days}
                onChange={(e) => setEditForm((p) => ({ ...p, delivery_days: e.target.value }))}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="label-text">Proposal</label>
            <textarea
              rows={4}
              required
              value={editForm.proposal}
              onChange={(e) => setEditForm((p) => ({ ...p, proposal: e.target.value }))}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditingBid(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
