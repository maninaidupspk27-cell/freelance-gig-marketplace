import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search, SlidersHorizontal, RotateCcw, ChevronLeft, ChevronRight } from 'lucide-react';
import { gigsApi, skillsApi } from '../services/endpoints';
import GigCard from '../components/ui/GigCard';
import { SkeletonCard } from '../components/ui/Loader';
import EmptyState from '../components/ui/EmptyState';
import AlertBanner from '../components/ui/AlertBanner';
import { getApiErrorMessage } from '../utils/format';

export default function GigsPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const [searchInput, setSearchInput] = useState(searchParams.get('search') || '');
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [skill, setSkill] = useState(searchParams.get('skill') || '');
  const [minBudget, setMinBudget] = useState(searchParams.get('minBudget') || '');
  const [maxBudget, setMaxBudget] = useState(searchParams.get('maxBudget') || '');
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);

  const [gigs, setGigs] = useState([]);
  const [skills, setSkills] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 0, total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    skillsApi
      .list()
      .then((res) => setSkills(res.data.skills || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    let active = true;
    const loadGigs = async () => {
      setLoading(true);
      setError('');

      const params = {
        page,
        limit: 9,
        sort,
      };
      const q = searchParams.get('search');
      if (q) params.search = q;
      if (status) params.status = status;
      if (skill) params.skill = skill;
      if (minBudget) params.minBudget = minBudget;
      if (maxBudget) params.maxBudget = maxBudget;

      try {
        const res = await gigsApi.list(params);
        if (!active) return;
        setGigs(res.data.gigs || []);
        setPagination(res.data.pagination || { page: 1, totalPages: 0, total: 0 });
      } catch (err) {
        if (active) setError(getApiErrorMessage(err));
      } finally {
        if (active) setLoading(false);
      }
    };
    loadGigs();
    return () => {
      active = false;
    };
  }, [searchParams, status, skill, minBudget, maxBudget, sort, page]);

  const applySearch = (e) => {
    e.preventDefault();
    const next = new URLSearchParams(searchParams);
    if (searchInput.trim()) next.set('search', searchInput.trim());
    else next.delete('search');
    next.set('page', '1');
    setPage(1);
    setSearchParams(next);
  };

  const resetFilters = () => {
    setSearchInput('');
    setStatus('');
    setSkill('');
    setMinBudget('');
    setMaxBudget('');
    setSort('newest');
    setPage(1);
    setSearchParams({});
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-600">
            Marketplace Directory
          </p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-slate-900">
            Explore Freelance Gigs
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {loading ? 'Searching live listings...' : `${pagination.total} gig${pagination.total === 1 ? '' : 's'} matched your filters`}
          </p>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="card mt-6 p-4 sm:p-5 space-y-4">
        <form onSubmit={applySearch} className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by gig title or description..."
              className="input-field pl-10"
            />
          </div>
          <button type="submit" className="btn-dark shrink-0">
            <Search className="h-4 w-4" />
            Search
          </button>
          <button type="button" onClick={resetFilters} className="btn-secondary shrink-0">
            <RotateCcw className="h-4 w-4" />
            Reset
          </button>
        </form>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5 pt-2 border-t border-slate-100">
          <div>
            <label className="label-text">Status</label>
            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              className="input-field"
            >
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div>
            <label className="label-text">Skill</label>
            <select
              value={skill}
              onChange={(e) => {
                setSkill(e.target.value);
                setPage(1);
              }}
              className="input-field"
            >
              <option value="">All skills</option>
              {skills.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="label-text">Min Budget ($)</label>
            <input
              type="number"
              min="1"
              value={minBudget}
              onChange={(e) => {
                setMinBudget(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. 200"
              className="input-field"
            />
          </div>

          <div>
            <label className="label-text">Max Budget ($)</label>
            <input
              type="number"
              min="1"
              value={maxBudget}
              onChange={(e) => {
                setMaxBudget(e.target.value);
                setPage(1);
              }}
              placeholder="e.g. 2000"
              className="input-field"
            />
          </div>

          <div>
            <label className="label-text inline-flex items-center gap-1">
              <SlidersHorizontal className="h-3 w-3" />
              Sort By
            </label>
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              className="input-field"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="budget_desc">Highest budget</option>
              <option value="budget_asc">Lowest budget</option>
              <option value="deadline_asc">Earliest deadline</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="mt-6">
          <AlertBanner type="error" title="Could not load gigs">
            {error}
          </AlertBanner>
        </div>
      )}

      {/* Results Grid */}
      <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          Array.from({ length: 6 }).map((_, i) => <SkeletonCard key={i} />)
        ) : gigs.length === 0 ? (
          <div className="md:col-span-2 lg:col-span-3">
            <EmptyState
              title="No gigs match your criteria"
              description="Try clearing a filter or searching with broader keywords."
              action={
                <button type="button" onClick={resetFilters} className="btn-secondary">
                  Clear all filters
                </button>
              }
            />
          </div>
        ) : (
          gigs.map((gig) => <GigCard key={gig.id} gig={gig} />)
        )}
      </div>

      {/* Pagination */}
      {!loading && pagination.totalPages > 1 && (
        <div className="mt-10 flex items-center justify-between border-t border-slate-200 pt-6">
          <p className="text-xs sm:text-sm text-slate-600 tabular-nums">
            Page <span className="font-bold text-slate-900">{pagination.page}</span> of{' '}
            <span className="font-bold text-slate-900">{pagination.totalPages}</span>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={!pagination.hasPrevPage}
              className="btn-secondary py-2 px-3"
            >
              <ChevronLeft className="h-4 w-4" />
              Prev
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => p + 1)}
              disabled={!pagination.hasNextPage}
              className="btn-secondary py-2 px-3"
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
