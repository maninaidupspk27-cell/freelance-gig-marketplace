import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  Upload,
  Download,
  CheckCircle2,
  XCircle,
  Trash2,
  Link as LinkIcon,
  Star,
  Paperclip,
} from 'lucide-react';
import { contractsApi, milestonesApi, reviewsApi } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import StatusBadge from '../components/ui/StatusBadge';
import StarRating from '../components/ui/StarRating';
import Modal from '../components/ui/Modal';
import { PageLoader } from '../components/ui/Loader';
import AlertBanner from '../components/ui/AlertBanner';
import { formatBytes, formatCurrency, formatDate, getApiErrorMessage } from '../utils/format';

export default function ContractDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();

  const [contract, setContract] = useState(null);
  const [files, setFiles] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Add Milestone modal
  const [msModalOpen, setMsModalOpen] = useState(false);
  const [msForm, setMsForm] = useState({ title: '', description: '', amount: '', due_date: '' });

  // Submit deliverable modal
  const [submitTarget, setSubmitTarget] = useState(null);
  const [deliverableLink, setDeliverableLink] = useState('');
  const [deliverableFile, setDeliverableFile] = useState(null);

  // Review form state
  const [reviewForm, setReviewForm] = useState({ rating: 5, comment: '' });

  const isClientOwner = user && contract && Number(user.id) === Number(contract.client_id);
  const isFreelancerAssigned = user && contract && Number(user.id) === Number(contract.freelancer_id);
  const isAdmin = user?.role === 'admin';
  const canManageClientActions = isClientOwner || isAdmin;

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [ctRes, filesRes, revRes] = await Promise.all([
        contractsApi.getById(id),
        contractsApi.listFiles(id),
        reviewsApi.listForContract(id),
      ]);
      setContract(ctRes.data.contract);
      setFiles(filesRes.data.files || []);
      setReviews(revRes.data.reviews || []);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateMilestone = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await milestonesApi.create(id, {
        title: msForm.title.trim(),
        description: msForm.description.trim(),
        amount: Number(msForm.amount),
        due_date: msForm.due_date || null,
      });
      toast.success('Milestone added!');
      setMsModalOpen(false);
      setMsForm({ title: '', description: '', amount: '', due_date: '' });
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMilestone = async (msId) => {
    if (!window.confirm('Delete this milestone?')) return;
    setBusy(true);
    try {
      await milestonesApi.remove(msId);
      toast.success('Milestone deleted.');
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitDeliverable = async (e) => {
    e.preventDefault();
    if (!submitTarget) return;
    setBusy(true);
    try {
      if (deliverableFile) {
        await milestonesApi.uploadDeliverable(submitTarget.id, deliverableFile);
        toast.success('Deliverable file uploaded and submitted!');
      } else if (deliverableLink.trim().length >= 3) {
        await milestonesApi.submitLink(submitTarget.id, deliverableLink.trim());
        toast.success('Deliverable link submitted!');
      } else {
        toast.error('Upload a file or enter a deliverable URL/reference.');
        setBusy(false);
        return;
      }
      setSubmitTarget(null);
      setDeliverableFile(null);
      setDeliverableLink('');
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApproveMilestone = async (msId) => {
    setBusy(true);
    try {
      const res = await milestonesApi.approve(msId);
      toast.success(
        res.data.contract_auto_completed
          ? 'Milestone approved — contract and gig automatically completed!'
          : 'Milestone approved!'
      );
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRejectMilestone = async (msId) => {
    setBusy(true);
    try {
      await milestonesApi.reject(msId);
      toast.info('Milestone rejected. Freelancer can resubmit.');
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDownload = async (msId) => {
    try {
      await milestonesApi.downloadDeliverable(msId);
      toast.info('Downloading deliverable...');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleContractStatus = async (status) => {
    if (!window.confirm(`Mark this contract as "${status}"?`)) return;
    setBusy(true);
    try {
      await contractsApi.updateStatus(id, status);
      toast.success(`Contract marked as ${status}.`);
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await reviewsApi.createForContract(id, {
        rating: reviewForm.rating,
        comment: reviewForm.comment.trim(),
      });
      toast.success('Review submitted! Thank you for your feedback.');
      setReviewForm({ rating: 5, comment: '' });
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteReview = async (reviewId) => {
    if (!window.confirm('Delete this review?')) return;
    setBusy(true);
    try {
      await reviewsApi.remove(reviewId);
      toast.success('Review deleted.');
      await loadAll();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <PageLoader label="Loading contract workspace..." />;
  if (error || !contract) {
    return (
      <div className="space-y-4">
        <AlertBanner type="error">{error || 'Contract not found'}</AlertBanner>
        <Link to="/contracts" className="btn-secondary">
          <ArrowLeft className="h-4 w-4" />
          Back to Contracts
        </Link>
      </div>
    );
  }

  const remainingBudget = Math.max(
    0,
    Number(contract.agreed_amount) - Number(contract.allocated_amount || 0)
  );
  const allMilestonesApproved =
    Number(contract.total_milestones) > 0 &&
    Number(contract.approved_milestones) === Number(contract.total_milestones);
  const hasApprovedWork = Number(contract.approved_milestones) > 0;
  const alreadyReviewed = reviews.some((r) => Number(r.reviewer_id) === Number(user.id));
  const canSubmitReview =
    (isClientOwner || isFreelancerAssigned) &&
    contract.status === 'completed' &&
    hasApprovedWork &&
    !alreadyReviewed;

  return (
    <div className="space-y-6">
      <Link to="/contracts" className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
        <ArrowLeft className="h-4 w-4" />
        Back to Contracts
      </Link>

      {/* Header Summary Card */}
      <div className="card p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Contract #{contract.id}
              </span>
              <StatusBadge status={contract.status} />
            </div>
            <h1 className="mt-2 text-2xl sm:text-3xl font-extrabold text-slate-900">
              {contract.gig_title}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Client:{' '}
              <Link to={`/users/${contract.client_id}/reviews`} className="font-semibold text-slate-800 hover:text-emerald-700">
                {contract.client_name}
              </Link>{' '}
              · Freelancer:{' '}
              <Link to={`/users/${contract.freelancer_id}/reviews`} className="font-semibold text-slate-800 hover:text-emerald-700">
                {contract.freelancer_name}
              </Link>
            </p>
          </div>

          {canManageClientActions && contract.status === 'active' && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => handleContractStatus('completed')}
                disabled={busy || !allMilestonesApproved}
                title={
                  allMilestonesApproved
                    ? 'Mark this contract as completed'
                    : 'Add and approve at least one milestone before completing this contract'
                }
                className="btn-primary py-2 px-3.5 text-xs"
              >
                <CheckCircle2 className="h-4 w-4" />
                Mark Completed
              </button>
              <button
                type="button"
                onClick={() => handleContractStatus('cancelled')}
                disabled={busy}
                className="btn-secondary py-2 px-3.5 text-xs text-rose-600 hover:bg-rose-50"
              >
                <XCircle className="h-4 w-4" />
                Cancel
              </button>
            </div>
          )}
        </div>

        {contract.status === 'completed' && !hasApprovedWork && (
          <AlertBanner type="warning" title="Legacy completion detected (no approved milestones)">
            This contract was previously marked completed with 0 milestones and $0 approved before
            milestone-completion validation was enforced. New contracts cannot be completed or
            reviewed without at least one approved milestone.
          </AlertBanner>
        )}

        <div className="grid gap-4 sm:grid-cols-4 border-t border-slate-100 pt-5">
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase">Agreed</p>
            <p className="text-xl font-extrabold text-slate-900 tabular-nums">
              {formatCurrency(contract.agreed_amount)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase">Allocated</p>
            <p className="text-xl font-extrabold text-slate-900 tabular-nums">
              {formatCurrency(contract.allocated_amount)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase">Approved</p>
            <p className="text-xl font-extrabold text-emerald-600 tabular-nums">
              {formatCurrency(contract.approved_amount)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400 font-semibold uppercase">Unallocated</p>
            <p className="text-xl font-extrabold text-slate-600 tabular-nums">
              {formatCurrency(remainingBudget)}
            </p>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-slate-600">
              Overall Progress ({contract.approved_milestones}/{contract.total_milestones} milestones approved)
            </span>
            <span className="font-bold text-emerald-700 tabular-nums">
              {contract.progress_percent || 0}%
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${contract.progress_percent || 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* Milestones Section */}
      <div className="card p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Milestones ({contract.milestones?.length || 0})
            </h2>
            <p className="text-xs text-slate-500">
              Approving all milestones automatically completes both the contract and parent gig.
            </p>
          </div>
          {canManageClientActions && contract.status === 'active' && (
            <button
              type="button"
              onClick={() => setMsModalOpen(true)}
              className="btn-primary py-2 px-3.5 text-xs"
            >
              <Plus className="h-4 w-4" />
              Add Milestone
            </button>
          )}
        </div>

        {!contract.milestones || contract.milestones.length === 0 ? (
          <p className="text-sm text-slate-500 py-4">No milestones have been defined yet.</p>
        ) : (
          <div className="space-y-3">
            {contract.milestones.map((ms) => {
              const isLocalFile =
                ms.deliverable_path &&
                !ms.deliverable_path.startsWith('http://') &&
                !ms.deliverable_path.startsWith('https://');

              return (
                <div
                  key={ms.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 flex flex-col gap-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900">{ms.title}</h3>
                        <StatusBadge status={ms.status} />
                      </div>
                      {ms.description && (
                        <p className="mt-1 text-xs text-slate-600">{ms.description}</p>
                      )}
                      <p className="mt-1 text-[11px] text-slate-400">
                        Due: {formatDate(ms.due_date)}
                        {ms.approved_at ? ` · Approved: ${formatDate(ms.approved_at)}` : ''}
                      </p>
                    </div>
                    <p className="text-lg font-extrabold text-slate-900 tabular-nums">
                      {formatCurrency(ms.amount)}
                    </p>
                  </div>

                  {ms.deliverable_path && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white border border-slate-200 px-3 py-2 text-xs">
                      <span className="truncate font-medium text-slate-700 inline-flex items-center gap-1.5">
                        {isLocalFile ? <Paperclip className="h-3.5 w-3.5 text-emerald-600" /> : <LinkIcon className="h-3.5 w-3.5 text-sky-600" />}
                        {ms.deliverable_path}
                      </span>
                      {isLocalFile ? (
                        <button
                          type="button"
                          onClick={() => handleDownload(ms.id)}
                          className="font-bold text-emerald-700 hover:underline inline-flex items-center gap-1"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download
                        </button>
                      ) : (
                        <a
                          href={ms.deliverable_path}
                          target="_blank"
                          rel="noreferrer"
                          className="font-bold text-sky-700 hover:underline"
                        >
                          Open Link
                        </a>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2">
                    {isFreelancerAssigned &&
                      contract.status === 'active' &&
                      ['pending', 'rejected'].includes(ms.status) && (
                        <button
                          type="button"
                          onClick={() => {
                            setSubmitTarget(ms);
                            setDeliverableLink('');
                            setDeliverableFile(null);
                          }}
                          className="btn-primary py-1.5 px-3 text-xs"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          {ms.status === 'rejected' ? 'Resubmit Deliverable' : 'Submit Deliverable'}
                        </button>
                      )}

                    {canManageClientActions &&
                      contract.status === 'active' &&
                      ms.status === 'submitted' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleApproveMilestone(ms.id)}
                            disabled={busy}
                            className="btn-primary py-1.5 px-3 text-xs"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectMilestone(ms.id)}
                            disabled={busy}
                            className="btn-secondary py-1.5 px-3 text-xs text-rose-600 hover:bg-rose-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </>
                      )}

                    {canManageClientActions &&
                      contract.status === 'active' &&
                      ['pending', 'rejected'].includes(ms.status) && (
                        <button
                          type="button"
                          onClick={() => handleDeleteMilestone(ms.id)}
                          disabled={busy}
                          className="btn-ghost py-1.5 px-2.5 text-xs text-rose-600 hover:bg-rose-50 ml-auto"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Deliverable Files Vault */}
      {files.length > 0 && (
        <div className="card p-6">
          <h2 className="text-base font-bold text-slate-900">Deliverable Files ({files.length})</h2>
          <div className="mt-4 divide-y divide-slate-100">
            {files.map((f) => (
              <div key={f.milestone_id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                <div>
                  <p className="font-semibold text-slate-900">{f.milestone_title}</p>
                  <p className="text-xs text-slate-500">
                    {f.is_local_file ? `${f.filename} (${formatBytes(f.size_bytes)})` : 'External link deliverable'}
                  </p>
                </div>
                {f.is_local_file && (
                  <button
                    type="button"
                    onClick={() => handleDownload(f.milestone_id)}
                    className="btn-secondary py-1.5 px-3 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reviews Section */}
      <div className="card p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2">
          <Star className="h-5 w-5 text-amber-400 fill-amber-400" />
          <h2 className="text-lg font-bold text-slate-900">Contract Reviews ({reviews.length})</h2>
        </div>

        {contract.status !== 'completed' && (
          <AlertBanner type="info">
            Reviews open automatically once this contract is marked <strong>completed</strong>.
          </AlertBanner>
        )}

        {canSubmitReview && (
          <form onSubmit={handleSubmitReview} className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-5 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Leave a review for {isClientOwner ? contract.freelancer_name : contract.client_name}
            </h3>
            <div>
              <span className="label-text">Rating</span>
              <StarRating
                size="lg"
                value={reviewForm.rating}
                onChange={(rating) => setReviewForm((p) => ({ ...p, rating }))}
              />
            </div>
            <div>
              <label className="label-text">Written Feedback</label>
              <textarea
                rows={3}
                value={reviewForm.comment}
                onChange={(e) => setReviewForm((p) => ({ ...p, comment: e.target.value }))}
                placeholder="Share how collaboration, communication, and quality went..."
                className="input-field"
              />
            </div>
            <button type="submit" disabled={busy} className="btn-primary">
              Submit Review
            </button>
          </form>
        )}

        {reviews.length === 0 ? (
          <p className="text-sm text-slate-500">No reviews submitted for this contract yet.</p>
        ) : (
          <div className="space-y-3">
            {reviews.map((rev) => (
              <div key={rev.id} className="rounded-xl border border-slate-200 p-4 flex items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-bold text-slate-900">{rev.reviewer_name}</p>
                    <span className="text-xs text-slate-400">→ {rev.reviewee_name}</span>
                  </div>
                  <div className="mt-1">
                    <StarRating value={rev.rating} />
                  </div>
                  <p className="mt-2 text-sm text-slate-700">{rev.comment || 'No comment provided.'}</p>
                </div>
                {(Number(rev.reviewer_id) === Number(user.id) || isAdmin) && (
                  <button
                    type="button"
                    onClick={() => handleDeleteReview(rev.id)}
                    className="btn-ghost p-2 text-rose-600 hover:bg-rose-50"
                    title="Delete review"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Add Milestone Modal */}
      <Modal
        open={msModalOpen}
        onClose={() => setMsModalOpen(false)}
        title="Add New Milestone"
        subtitle={`Remaining unallocated budget: ${formatCurrency(remainingBudget)}`}
      >
        <form onSubmit={handleCreateMilestone} className="space-y-4">
          <div>
            <label className="label-text">Milestone Title</label>
            <input
              type="text"
              required
              value={msForm.title}
              onChange={(e) => setMsForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. REST API & Authentication"
              className="input-field"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label-text">Amount ($)</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                value={msForm.amount}
                onChange={(e) => setMsForm((p) => ({ ...p, amount: e.target.value }))}
                className="input-field"
              />
            </div>
            <div>
              <label className="label-text">Due Date (optional)</label>
              <input
                type="date"
                value={msForm.due_date}
                onChange={(e) => setMsForm((p) => ({ ...p, due_date: e.target.value }))}
                className="input-field"
              />
            </div>
          </div>
          <div>
            <label className="label-text">Description</label>
            <textarea
              rows={3}
              value={msForm.description}
              onChange={(e) => setMsForm((p) => ({ ...p, description: e.target.value }))}
              className="input-field"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setMsModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary">
              Create Milestone
            </button>
          </div>
        </form>
      </Modal>

      {/* Submit Deliverable Modal */}
      <Modal
        open={Boolean(submitTarget)}
        onClose={() => setSubmitTarget(null)}
        title="Submit Deliverable"
        subtitle={submitTarget?.title}
      >
        <form onSubmit={handleSubmitDeliverable} className="space-y-4">
          <div>
            <label className="label-text">Upload File (recommended, max 5 MB)</label>
            <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-5 text-sm font-medium text-slate-600 hover:border-emerald-400 cursor-pointer">
              <Upload className="h-4 w-4 text-emerald-600" />
              {deliverableFile ? deliverableFile.name : 'Select PDF, ZIP, TXT, PNG, DOC...'}
              <input
                type="file"
                className="hidden"
                onChange={(e) => setDeliverableFile(e.target.files?.[0] || null)}
              />
            </label>
          </div>
          <div className="text-center text-xs font-semibold uppercase tracking-wide text-slate-400">
            — OR —
          </div>
          <div>
            <label className="label-text">External Deliverable Link</label>
            <input
              type="text"
              value={deliverableLink}
              onChange={(e) => setDeliverableLink(e.target.value)}
              placeholder="https://github.com/... or https://drive.google.com/..."
              className="input-field"
              disabled={Boolean(deliverableFile)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setSubmitTarget(null)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary">
              {busy ? 'Submitting...' : 'Submit Work'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
