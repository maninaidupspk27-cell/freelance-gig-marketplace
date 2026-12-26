import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Mail, Calendar, DollarSign, Info, Award, ArrowLeft } from 'lucide-react';
import { reviewsApi } from '../services/endpoints';
import { useAuth } from '../context/AuthContext';
import StarRating from '../components/ui/StarRating';
import { PageLoader } from '../components/ui/Loader';
import AlertBanner from '../components/ui/AlertBanner';
import EmptyState from '../components/ui/EmptyState';
import { formatCurrency, formatDate, getInitials } from '../utils/format';

export default function ProfilePage({ publicView = false }) {
  const { userId: paramUserId } = useParams();
  const { user: authUser } = useAuth();
  const targetUserId = publicView ? paramUserId : authUser?.id;

  const [profileUser, setProfileUser] = useState(publicView ? null : authUser);
  const [summary, setSummary] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!targetUserId) {
      setLoading(false);
      return;
    }
    let active = true;
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const res = await reviewsApi.listForUser(targetUserId, { page: 1, limit: 20, sort: 'newest' });
        if (!active) return;
        setProfileUser(publicView ? res.data.user : { ...authUser, ...res.data.user });
        setSummary(res.data.rating_summary);
        setReviews(res.data.reviews || []);
      } catch (err) {
        if (active) setError(err.response?.data?.error?.message || 'Unable to load user profile.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [targetUserId, publicView, authUser]);

  if (loading) return <PageLoader label="Loading profile and reviews..." />;
  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <AlertBanner type="error">{error}</AlertBanner>
      </div>
    );
  }
  if (!profileUser) return null;

  const wrapperClass = publicView ? 'mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8' : 'space-y-6';

  return (
    <div className={wrapperClass}>
      {publicView && (
        <Link to="/gigs" className="mb-6 inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900">
          <ArrowLeft className="h-4 w-4" />
          Back to Marketplace
        </Link>
      )}

      <div className="card p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl bg-slate-900 text-2xl font-extrabold text-emerald-400">
            {getInitials(profileUser.name)}
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-extrabold text-slate-900">{profileUser.name}</h1>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-emerald-700 ring-1 ring-emerald-200">
                {profileUser.role}
              </span>
            </div>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              {profileUser.bio || 'No bio added yet.'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-500">
              {!publicView && profileUser.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5" />
                  {profileUser.email}
                </span>
              )}
              {profileUser.role === 'freelancer' && (
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700">
                  <DollarSign className="h-3.5 w-3.5 text-emerald-600" />
                  {formatCurrency(profileUser.hourly_rate)}/hr
                </span>
              )}
              {!publicView && profileUser.created_at && (
                <span className="inline-flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5" />
                  Joined {formatDate(profileUser.created_at)}
                </span>
              )}
            </div>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 px-5 py-3 text-center">
            <p className="text-2xl font-extrabold text-slate-900 tabular-nums">
              {summary?.avg_rating ? Number(summary.avg_rating).toFixed(1) : '—'}
            </p>
            <StarRating value={summary?.avg_rating || 0} />
            <p className="mt-1 text-xs text-slate-500">
              {summary?.total_reviews || 0} review{summary?.total_reviews === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        {!publicView && authUser?.skills?.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
                <Award className="h-3.5 w-3.5 text-emerald-600" />
                My Skills
              </p>
              <Link to="/dashboard/freelancer/skills" className="text-xs font-semibold text-emerald-700 hover:underline">
                Manage skills
              </Link>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {authUser.skills.map((s) => (
                <span
                  key={s.id}
                  className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700"
                >
                  {s.name}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {!publicView && (
        <AlertBanner type="info" title="Phase 1 Backend Note">
          <span className="inline-flex items-center gap-1">
            <Info className="h-3.5 w-3.5 inline" />
            Editing profile details (name, bio, hourly rate) and avatar uploads are not exposed in the
            Phase 1 SQLite API. Profile updates are available in the Phase 2 MongoDB backend.
          </span>
        </AlertBanner>
      )}

      {/* Rating Breakdown + Reviews */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="lg:col-span-4 card p-6 h-fit">
          <h2 className="text-sm font-bold text-slate-900">Rating Breakdown</h2>
          <div className="mt-4 space-y-2.5">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = summary?.rating_breakdown?.[star] || 0;
              const pct =
                summary?.total_reviews > 0 ? Math.round((count / summary.total_reviews) * 100) : 0;
              return (
                <div key={star} className="flex items-center gap-3 text-xs">
                  <span className="w-8 font-semibold text-slate-600">{star}★</span>
                  <div className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className="h-full rounded-full bg-amber-400" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-7 text-right text-slate-500 tabular-nums">{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-8 space-y-4">
          <h2 className="text-lg font-bold text-slate-900">
            Verified Reviews ({reviews.length})
          </h2>
          {reviews.length === 0 ? (
            <EmptyState
              title="No reviews yet"
              description="Reviews appear automatically after completed contracts receive ratings."
            />
          ) : (
            reviews.map((rev) => (
              <div key={rev.id} className="card p-5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-slate-900">{rev.reviewer_name}</p>
                    <p className="text-xs text-slate-500">
                      {rev.reviewer_role} · Gig: {rev.gig_title}
                    </p>
                  </div>
                  <div className="text-right">
                    <StarRating value={rev.rating} />
                    <p className="text-[11px] text-slate-400 mt-0.5">{formatDate(rev.created_at)}</p>
                  </div>
                </div>
                <p className="text-sm text-slate-700 leading-relaxed">
                  {rev.comment || 'No written comment provided.'}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
