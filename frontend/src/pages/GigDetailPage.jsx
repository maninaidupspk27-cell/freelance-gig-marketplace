import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Calendar,
  Users,
  Paperclip,
  Download,
  Upload,
  Trash2,
  Gavel,
  CheckCircle2,
  XCircle,
  Ban,
  Edit3,
  Clock,
} from 'lucide-react';
import { gigsApi, bidsApi } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import StatusBadge from '../components/ui/StatusBadge';
import StarRating from '../components/ui/StarRating';
import { PageLoader } from '../components/ui/Loader';
import AlertBanner from '../components/ui/AlertBanner';
import Modal from '../components/ui/Modal';
import { formatCurrency, formatDate, getApiErrorMessage } from '../utils/format';

export default function GigDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const toast = useToast();

  const [gig, setGig] = useState(null);
  const [bids, setBids] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  // Bid submission modal
  const [bidModalOpen, setBidModalOpen] = useState(false);
  const [bidForm, setBidForm] = useState({ amount: '', delivery_days: '', proposal: '' });
  const [bidError, setBidError] = useState('');

  const isOwner = user && gig && Number(user.id) === Number(gig.client_id);
  const isAdmin = user?.role === 'admin';
  const canManageGig = isOwner || isAdmin;
  const isFreelancer = user?.role === 'freelancer';

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const gigRes = await gigsApi.getById(id);
      const loadedGig = gigRes.data.gig;
      setGig(loadedGig);

      if (user && (user.role === 'admin' || Number(user.id) === Number(loadedGig.client_id))) {
        try {
          const bidsRes = await bidsApi.listForGig(id);
          setBids(bidsRes.data.bids || []);
        } catch {
          setBids([]);
        }
      } else {
        setBids([]);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleBidSubmit = async (e) => {
    e.preventDefault();
    setBidError('');
    if (!bidForm.amount || Number(bidForm.amount) <= 0) {
      setBidError('Please enter a positive bid amount.');
      return;
    }
    if (!bidForm.delivery_days || Number(bidForm.delivery_days) < 1) {
      setBidError('Delivery days must be a positive integer.');
      return;
    }
    if (bidForm.proposal.trim().length < 10) {
      setBidError('Proposal must be at least 10 characters.');
      return;
    }

    setBusyAction(true);
    try {
      await bidsApi.submit(id, {
        amount: Number(bidForm.amount),
        delivery_days: Number(bidForm.delivery_days),
        proposal: bidForm.proposal.trim(),
      });
      toast.success('Bid submitted successfully!');
      setBidModalOpen(false);
      setBidForm({ amount: '', delivery_days: '', proposal: '' });
      await loadData();
    } catch (err) {
      setBidError(getApiErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleAcceptBid = async (bidId) => {
    if (!window.confirm('Accept this bid? A contract will be created and competing bids will be rejected.')) {
      return;
    }
    setBusyAction(true);
    try {
      const res = await bidsApi.accept(bidId);
      const contractId = res.data.contract?.id;
      toast.success(`Bid accepted! Contract #${contractId} created.`);
      navigate(contractId ? `/contracts/${contractId}` : '/contracts');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleRejectBid = async (bidId) => {
    setBusyAction(true);
    try {
      await bidsApi.reject(bidId);
      toast.success('Bid rejected.');
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleCancelGig = async () => {
    if (!window.confirm('Cancel this open gig? Any pending bids will be rejected.')) return;
    setBusyAction(true);
    try {
      await gigsApi.cancel(id);
      toast.success('Gig cancelled.');
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteGig = async () => {
    if (!window.confirm('Permanently delete this gig? This cannot be undone.')) return;
    setBusyAction(true);
    try {
      await gigsApi.remove(id);
      toast.success('Gig deleted.');
      navigate(isAdmin ? '/dashboard/admin/gigs' : '/dashboard/client/gigs');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  const handleUploadAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyAction(true);
    try {
      await gigsApi.uploadAttachment(id, file);
      toast.success('Gig attachment uploaded!');
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      e.target.value = '';
      setBusyAction(false);
    }
  };

  const handleDownloadAttachment = async () => {
    try {
      await gigsApi.downloadAttachment(id);
      toast.info('Downloading gig attachment...');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDeleteAttachment = async () => {
    if (!window.confirm('Remove the attached brief file?')) return;
    setBusyAction(true);
    try {
      await gigsApi.deleteAttachment(id);
      toast.success('Attachment removed.');
      await loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusyAction(false);
    }
  };

  if (loading) return <PageLoader label="Loading gig details..." />;
  if (error || !gig) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <AlertBanner type="error" title="Unable to load gig">
          {error || 'Gig not found'}
        </AlertBanner>
        <Link to="/gigs" className="btn-secondary mt-6">
          <ArrowLeft className="h-4 w-4" />
          Back to Gigs
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <Link to="/gigs" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" />
        Back to Marketplace
      </Link>

      <div className="mt-6 grid gap-8 lg:grid-cols-12">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-6">
          <div className="card p-6 sm:p-8">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <StatusBadge status={gig.status} />
                <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-900">
                  {gig.title}
                </h1>
                <p className="mt-2 text-sm text-slate-500">
                  Posted by{' '}
                  <Link
                    to={`/users/${gig.client_id}/reviews`}
                    className="font-semibold text-emerald-700 hover:underline"
                  >
                    {gig.client_name}
                  </Link>{' '}
                  · {formatDate(gig.created_at)}
                </p>
              </div>
            </div>

            <div className="mt-6 border-t border-slate-100 pt-6">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Project Description
              </h2>
              <p className="mt-3 whitespace-pre-line text-sm sm:text-base leading-relaxed text-slate-700">
                {gig.description}
              </p>
            </div>

            {gig.skills?.length > 0 && (
              <div className="mt-6 border-t border-slate-100 pt-6">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Required Skills
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {gig.skills.map((skill) => (
                    <Link
                      key={skill.id}
                      to={`/gigs?skill=${encodeURIComponent(skill.name)}`}
                      className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-100 transition"
                    >
                      {skill.name}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Attachment Section */}
            <div className="mt-6 border-t border-slate-100 pt-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
                  <Paperclip className="h-3.5 w-3.5" />
                  Brief Attachment
                </h2>
                {canManageGig && (
                  <label className="btn-secondary py-1.5 px-3 text-xs cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    {gig.attachment_path ? 'Replace File' : 'Upload Brief'}
                    <input
                      type="file"
                      className="hidden"
                      onChange={handleUploadAttachment}
                      disabled={busyAction}
                    />
                  </label>
                )}
              </div>

              {gig.attachment_path ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {gig.attachment_path}
                    </p>
                    <p className="text-xs text-slate-500">Stored securely on server (max 5 MB)</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isAuthenticated ? (
                      <button
                        type="button"
                        onClick={handleDownloadAttachment}
                        className="btn-primary py-1.5 px-3 text-xs"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Download
                      </button>
                    ) : (
                      <Link to="/login" className="text-xs font-semibold text-emerald-700 hover:underline">
                        Log in to download
                      </Link>
                    )}
                    {canManageGig && (
                      <button
                        type="button"
                        onClick={handleDeleteAttachment}
                        disabled={busyAction}
                        className="btn-ghost py-1.5 px-2 text-rose-600 hover:bg-rose-50"
                        title="Remove attachment"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <p className="mt-2 text-sm text-slate-500">No attachment uploaded for this gig.</p>
              )}
            </div>
          </div>

          {/* Bids Table for Owner Client / Admin */}
          {canManageGig && (
            <div className="card p-6 sm:p-8">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Submitted Bids ({bids.length})
                  </h2>
                  <p className="text-xs text-slate-500">
                    Accepting one bid creates a contract and automatically rejects all other pending bids.
                  </p>
                </div>
              </div>

              {bids.length === 0 ? (
                <p className="mt-6 text-sm text-slate-500">No freelancers have bid on this gig yet.</p>
              ) : (
                <div className="mt-5 space-y-4">
                  {bids.map((bid) => (
                    <div
                      key={bid.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/users/${bid.freelancer_id}/reviews`}
                              className="text-sm font-bold text-slate-900 hover:text-emerald-700"
                            >
                              {bid.freelancer_name}
                            </Link>
                            <StatusBadge status={bid.status} />
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                            <StarRating value={bid.freelancer_avg_rating} showValue />
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3.5 w-3.5" />
                              {bid.delivery_days} day{bid.delivery_days === 1 ? '' : 's'}
                            </span>
                          </div>
                        </div>
                        <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                          {formatCurrency(bid.amount)}
                        </p>
                      </div>

                      <p className="text-sm text-slate-700 leading-relaxed">{bid.proposal}</p>

                      {isOwner && bid.status === 'pending' && gig.status === 'open' && (
                        <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200/70">
                          <button
                            type="button"
                            onClick={() => handleAcceptBid(bid.id)}
                            disabled={busyAction}
                            className="btn-primary py-1.5 px-3 text-xs"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Accept & Create Contract
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectBid(bid.id)}
                            disabled={busyAction}
                            className="btn-secondary py-1.5 px-3 text-xs text-rose-600 hover:bg-rose-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Side Summary Column */}
        <aside className="lg:col-span-4 space-y-5">
          <div className="card p-6 sticky top-24">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Project Budget
            </p>
            <p className="mt-1 text-3xl font-extrabold text-slate-900 tabular-nums">
              {formatCurrency(gig.budget)}
            </p>

            <dl className="mt-5 space-y-3 border-t border-slate-100 pt-5 text-sm">
              <div className="flex items-center justify-between">
                <dt className="inline-flex items-center gap-1.5 text-slate-500">
                  <Calendar className="h-4 w-4" />
                  Deadline
                </dt>
                <dd className="font-semibold text-slate-900">{formatDate(gig.deadline)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="inline-flex items-center gap-1.5 text-slate-500">
                  <Users className="h-4 w-4" />
                  Proposals
                </dt>
                <dd className="font-semibold text-slate-900 tabular-nums">{gig.bid_count ?? 0}</dd>
              </div>
            </dl>

            <div className="mt-6 space-y-2.5">
              {!isAuthenticated && gig.status === 'open' && (
                <Link to="/login" state={{ from: `/gigs/${id}` }} className="btn-primary w-full">
                  <Gavel className="h-4 w-4" />
                  Log in to Place a Bid
                </Link>
              )}

              {isFreelancer && gig.status === 'open' && (
                <button
                  type="button"
                  onClick={() => setBidModalOpen(true)}
                  className="btn-primary w-full"
                >
                  <Gavel className="h-4 w-4" />
                  Submit Proposal
                </button>
              )}

              {isFreelancer && gig.status !== 'open' && (
                <p className="rounded-xl bg-slate-100 p-3 text-center text-xs font-medium text-slate-600">
                  This gig is currently <strong>{gig.status}</strong> and not accepting bids.
                </p>
              )}

              {canManageGig && (
                <>
                  {gig.status === 'open' && (
                    <Link
                      to={`/dashboard/client/gigs/${gig.id}/edit`}
                      className="btn-secondary w-full"
                    >
                      <Edit3 className="h-4 w-4" />
                      Edit Gig
                    </Link>
                  )}
                  {gig.status === 'open' && (
                    <button
                      type="button"
                      onClick={handleCancelGig}
                      disabled={busyAction}
                      className="btn-secondary w-full text-amber-700 hover:bg-amber-50"
                    >
                      <Ban className="h-4 w-4" />
                      Cancel Gig
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleDeleteGig}
                    disabled={busyAction}
                    className="btn-ghost w-full text-rose-600 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete Gig
                  </button>
                </>
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Submit Bid Modal */}
      <Modal
        open={bidModalOpen}
        onClose={() => setBidModalOpen(false)}
        title="Submit a Bid"
        subtitle={`Propose your price and timeline for "${gig.title}"`}
      >
        <form onSubmit={handleBidSubmit} className="space-y-4">
          {bidError && <AlertBanner type="error">{bidError}</AlertBanner>}

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Bid Amount ($)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={bidForm.amount}
                onChange={(e) => setBidForm((p) => ({ ...p, amount: e.target.value }))}
                placeholder={String(gig.budget)}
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
                value={bidForm.delivery_days}
                onChange={(e) => setBidForm((p) => ({ ...p, delivery_days: e.target.value }))}
                placeholder="7"
                className="input-field"
              />
            </div>
          </div>

          <div>
            <label className="label-text">Proposal Message</label>
            <textarea
              rows={5}
              required
              value={bidForm.proposal}
              onChange={(e) => setBidForm((p) => ({ ...p, proposal: e.target.value }))}
              placeholder="Explain why you're the best fit, relevant experience, and delivery plan..."
              className="input-field"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setBidModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busyAction} className="btn-primary">
              {busyAction ? 'Submitting...' : 'Send Proposal'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
